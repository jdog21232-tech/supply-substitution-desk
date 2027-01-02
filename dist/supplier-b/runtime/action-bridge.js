import { serveActionBridge } from "./action-transport.js?v=b68ae5242c58";
serveActionBridge().catch(error => { document.body.textContent = `Action bridge error: ${error.message}`; });
