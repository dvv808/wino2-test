import "./migrateUser";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { applyQuestTheme } from "./chrome";

// Easter egg: the Quest look survives a reload (five clicks on the Home logo).
applyQuestTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
