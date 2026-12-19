import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { OperatorApp } from "./windows/OperatorApp";
import { OutputApp } from "./windows/OutputApp";
import "./fonts.css";
import "./styles.css";
import "./themes.css";

// Satu bundle untuk semua jendela; label jendela menentukan tampilannya.
const isOutput = getCurrentWebviewWindow().label === "output";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isOutput ? (
      <OutputApp />
    ) : (
      <ErrorBoundary>
        <OperatorApp />
      </ErrorBoundary>
    )}
  </StrictMode>,
);
