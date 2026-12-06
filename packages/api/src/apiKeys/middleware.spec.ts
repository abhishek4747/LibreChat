import express from 'express';
import request from 'supertest';
import { Types } from 'mongoose';
import { PermissionBits } from 'librechat-data-provider';
import { createCheckAgentTriggerAccess, createCheckRemoteAgentAccess } from './middleware';

describe('createCheckRemoteAgentAccess', () => {
  it('preserves model-based authorization for existing remote agent routes', async () => {
    const getAgent = jest.fn(async () => ({ _id: new Types.ObjectId() }));
    const checkAccess = createCheckRemoteAgentAccess({
      getAgent,
      getEffectivePermissions: jest.fn(async () => PermissionBits.VIEW),
    });
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      Object.assign(req, { user: { id: new Types.ObjectId().toString(), role: 'USER' } });
      next();
    });
    app.post('/chat', checkAccess, (_req, res) => {
      res.status(204).send();
    });

    const response = await request(app).post('/chat').send({ model: 'agent-1' });

    expect(response.status).toBe(204);
    expect(getAgent).toHaveBeenCalledWith({ id: 'agent-1' });
  });
});

describe('createCheckRemoteAgentAccess with a model spec', () => {
  const modelSpecs = {
    list: [
      {
        name: 'rasoi-haiku',
        label: 'claude-haiku-5-5',
        mcpServers: ['rasoi'],
        preset: { endpoint: 'Rasoi', endpointType: 'custom', model: 'claude-haiku-5-5' },
      },
      {
        name: 'agent-spec',
        label: 'An agent',
        preset: { endpoint: 'agents', agent_id: 'agent_private' },
      },
    ],
  };

  function appWith(getAgent: jest.Mock, check = createCheckRemoteAgentAccess) {
    const checkAccess = check({
      getAgent,
      getEffectivePermissions: jest.fn(async () => PermissionBits.VIEW),
    });
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      Object.assign(req, {
        user: { id: new Types.ObjectId().toString(), role: 'USER' },
        config: { modelSpecs },
      });
      next();
    });
    const seen: { spec?: string; agent?: unknown } = {};
    app.post('/chat', checkAccess, (req, res) => {
      const r = req as unknown as { remoteModelSpec?: { name: string }; agent?: unknown };
      seen.spec = r.remoteModelSpec?.name;
      seen.agent = r.agent;
      res.status(204).send();
    });
    return { app, seen };
  }

  it('runs a configured spec when no saved agent has that id', async () => {
    const getAgent = jest.fn(async () => null);
    const { app, seen } = appWith(getAgent);

    const response = await request(app).post('/chat').send({ model: 'rasoi-haiku' });

    expect(response.status).toBe(204);
    expect(seen.spec).toBe('rasoi-haiku');
    expect(seen.agent).toBeUndefined();
  });

  it('prefers a saved agent over a spec of the same name', async () => {
    const getAgent = jest.fn(async () => ({ _id: new Types.ObjectId() }));
    const { app, seen } = appWith(getAgent);

    const response = await request(app).post('/chat').send({ model: 'rasoi-haiku' });

    expect(response.status).toBe(204);
    expect(seen.spec).toBeUndefined();
    expect(seen.agent).toBeDefined();
  });

  it('does not run a spec that points at an agent, or a name nobody configured', async () => {
    const getAgent = jest.fn(async () => null);
    const { app } = appWith(getAgent);

    for (const model of ['agent-spec', 'claude-haiku-5-5']) {
      const response = await request(app).post('/chat').send({ model });
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('model_not_found');
    }
  });

  it('is not offered to event triggers', async () => {
    const getAgent = jest.fn(async () => null);
    const { app } = appWith(getAgent, createCheckAgentTriggerAccess);

    const response = await request(app)
      .post('/chat')
      .send({ target: { agentId: 'rasoi-haiku' } });

    expect(response.status).toBe(404);
  });
});

describe('createCheckAgentTriggerAccess', () => {
  it('authorizes the actual event target instead of a top-level model field', async () => {
    const getAgent = jest.fn(async () => ({ _id: new Types.ObjectId() }));
    const getEffectivePermissions = jest.fn(async () => PermissionBits.VIEW);
    const checkAccess = createCheckAgentTriggerAccess({ getAgent, getEffectivePermissions });
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      Object.assign(req, { user: { id: new Types.ObjectId().toString(), role: 'USER' } });
      next();
    });
    app.post('/events', checkAccess, (_req, res) => {
      res.status(204).send();
    });

    const response = await request(app)
      .post('/events')
      .send({
        model: 'decoy-agent',
        target: { agentId: 'target-agent' },
      });

    expect(response.status).toBe(204);
    expect(getAgent).toHaveBeenCalledWith({ id: 'target-agent' });
    expect(getAgent).not.toHaveBeenCalledWith({ id: 'decoy-agent' });
  });

  it('does not fall back to model when the event target is absent', async () => {
    const getAgent = jest.fn(async () => ({ _id: new Types.ObjectId() }));
    const checkAccess = createCheckAgentTriggerAccess({
      getAgent,
      getEffectivePermissions: jest.fn(async () => PermissionBits.VIEW),
    });
    const app = express();
    app.use(express.json());
    app.post('/events', checkAccess, (_req, res) => {
      res.status(204).send();
    });

    const response = await request(app).post('/events').send({ model: 'decoy-agent' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('missing_model');
    expect(getAgent).not.toHaveBeenCalled();
  });
});
