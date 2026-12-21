// Freebuff Sites worker: serves the built static files from ./dist.
export default {
  fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
