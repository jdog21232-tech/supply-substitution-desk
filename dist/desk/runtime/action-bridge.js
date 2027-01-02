import { serveActionBridge } from "./action-transport.js?v=ee803bce3edf";
serveActionBridge().catch(error => { document.body.textContent = `Action bridge error: ${error.message}`; });
