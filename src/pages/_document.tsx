import { Html, Head, Main, NextScript } from "next/document";

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem("tracex:theme");
    var theme = (saved === "light" || saved === "dark" || saved === "amoled") ? saved : "amoled";
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme === "light" ? "light" : "dark";
    document.body && document.body.classList.add("tracex-theme-" + theme);
  } catch (e) {}
})();
`;

export default function Document() {
  return (
    <Html lang="en">
      <Head />
      <body className="tracex-theme-amoled" style={{ backgroundColor: "#000000", margin: 0 }}>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}