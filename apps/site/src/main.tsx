import { createRoot } from "react-dom/client";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource-variable/instrument-sans/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "./styles/base.css";
import "./styles/landing.css";
import App from "./App";

// Note: StrictMode is intentionally omitted at the root. @react-three/fiber
// unmounts its reconciler root synchronously during cleanup, which React 19
// flags as an error under StrictMode's double-invoked effects.
createRoot(document.getElementById("root")!).render(<App />);
