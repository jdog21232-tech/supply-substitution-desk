import { serveActionBridge } from "./action-transport.js?v=5699a234c3a6";
serveActionBridge().catch(error => { document.body.textContent = `Action bridge error: ${error.message}`; });
