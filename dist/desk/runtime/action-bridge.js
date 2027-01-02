import { serveActionBridge } from "./action-transport.js?v=456258d3884e";
serveActionBridge().catch(error => { document.body.textContent = `Action bridge error: ${error.message}`; });
