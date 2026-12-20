import { createRoot } from "react-dom/client";
import "@fontsource/newsreader/latin-400.css";
import "@fontsource/newsreader/latin-500.css";
import { Studio } from "./Studio";
const root = createRoot(document.getElementById("root")!);
Promise.all(
  [400, 500].map((weight) => document.fonts.load(weight + " 60px Newsreader")),
)
  .then(() => root.render(<Studio />))
  .catch(() =>
    root.render(
      <p>
        Local fonts unavailable.{" "}
        <button onClick={() => location.reload()}>Reload Studio</button>
      </p>,
    ),
  );
