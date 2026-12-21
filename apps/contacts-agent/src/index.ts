import { createAppContext, createServer } from './routes/api.js';

const app = createAppContext();
const server = createServer(app);

server.listen(app.config.port, () => {
  console.log(
    `[AgentGate] contacts-agent listening on http://localhost:${app.config.port} (mode=${
      app.config.useMockProvider ? 'mock' : 'gemini'
    }, SYNTHETIC DATA ONLY)`
  );
});

