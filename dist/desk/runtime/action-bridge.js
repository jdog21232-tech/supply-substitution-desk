import { serveActionBridge } from "./action-transport.js?v=3f3c0239c735";
serveActionBridge().catch(error => { document.body.textContent = `Action bridge error: ${error.message}`; });
