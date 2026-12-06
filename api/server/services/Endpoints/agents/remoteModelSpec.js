const { loadEphemeralAgent, applyModelSpecPreset } = require('@librechat/api');
const { getMCPServerTools } = require('~/server/services/Config');
const { getAccessibleMCPServers } = require('~/server/services/MCP');
const db = require('~/models');

/**
 * The agent a remote chat completion runs when its `model` names a model spec
 * rather than a saved agent (`checkAgentPermission` sets `req.remoteModelSpec`).
 *
 * It is the ephemeral agent a chat message on that spec gets, built the same way:
 * the spec's preset is applied as `buildEndpointOption` applies an enforced spec,
 * then `loadEphemeralAgent` adds the spec's MCP servers, tool options and prompt.
 * Nothing in the request widens it — the instructions are the spec's, and an
 * `ephemeralAgent` toggle in the body is resolved against the spec exactly as a
 * chat request's is.
 *
 * @param {import('express').Request} req
 * @param {import('librechat-data-provider').TModelSpec} modelSpec
 * @returns {Promise<import('librechat-data-provider').Agent | null>}
 */
async function loadModelSpecAgent(req, modelSpec) {
  const { endpoint, endpointType } = modelSpec.preset;
  const { parsedBody } = applyModelSpecPreset({
    modelSpec,
    parsedBody: {},
    endpoint,
    endpointType,
    includePresetDefaults: true,
  });
  // eslint-disable-next-line no-unused-vars -- the fields `buildOptions` keeps off the agent
  const { spec, iconURL, agent_id, chatProjectId, ...model_parameters } = parsedBody;
  return loadEphemeralAgent(
    {
      req: {
        user: req.user,
        config: req.config,
        body: { ephemeralAgent: req.body?.ephemeralAgent },
      },
      spec: modelSpec.name,
      endpoint,
      model_parameters,
    },
    {
      getAgent: db.getAgentWithVersionCount,
      getMCPServerTools,
      getAccessibleMCPServers,
    },
  );
}

module.exports = { loadModelSpecAgent };
