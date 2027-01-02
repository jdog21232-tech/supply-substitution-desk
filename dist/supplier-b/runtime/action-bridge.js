import { serveActionBridge } from "./action-transport.js?v=dc5c08babf25";
serveActionBridge().catch(error => { document.body.textContent = `Action bridge error: ${error.message}`; });
