import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/dejavu-sans/latin-400.css";
import "@fontsource/dejavu-sans/latin-700.css";
import "@fontsource/dejavu-sans/latin-400-italic.css";
import "@fontsource/dejavu-sans/latin-700-italic.css";
import "@fontsource/anton/latin-400.css";
import "@fontsource/anton/latin-ext-400.css";
import "@fontsource/playfair-display/latin-400.css";
import "@fontsource/playfair-display/latin-ext-400.css";
import "@fontsource/playfair-display/latin-700.css";
import "@fontsource/playfair-display/latin-ext-700.css";
import "@fontsource/playfair-display/latin-400-italic.css";
import "@fontsource/playfair-display/latin-ext-400-italic.css";
import "@fontsource/playfair-display/latin-700-italic.css";
import "@fontsource/playfair-display/latin-ext-700-italic.css";
import "./index.css";
import App from "./App.jsx";

document.addEventListener("gesturestart", (e) => e.preventDefault());

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
