import { makeGateway } from "../gateway.js";
const handler = makeGateway();
export default { fetch: handler.fetch };
