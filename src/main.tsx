import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { OperatorApp } from "./windows/OperatorApp";
import { OutputApp } from "./windows/OutputApp";
import { StageApp } from "./windows/StageApp";
import "./fonts.css";
import "./styles.css";
import "./themes.css";
import "./themes-extra.css";
import "./themes-modern.css";
import "./themes-galeri.css";
import "./themes-sinema.css";

// Satu bundle untuk semua jendela; label jendela menentukan tampilannya.
const label = getCurrentWebviewWindow().label;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {label === "output" ? (
      <OutputApp />
    ) : label === "stage" ? (
      <StageApp />
    ) : (
      <ErrorBoundary>
        <OperatorApp />
      </ErrorBoundary>
    )}
  </StrictMode>,
);
