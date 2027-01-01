import { createApp } from "./app.js";
import { config } from "./config.js";

const app = createApp();

app.listen(config.port, () => {
  console.log(`SafePRO GIGM API listening on port ${config.port}`);
});
