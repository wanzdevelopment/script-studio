import { AppConfigProvider } from "@renderer/providers/AppConfigProvider";
import { I18nProvider } from "@renderer/providers/I18nProvider";
import { ThemeProvider } from "@renderer/providers/ThemeProvider";
import { AppRouter } from "@renderer/router/AppRouter";

export function App() {
  return (
    <AppConfigProvider>
      <ThemeProvider>
        <I18nProvider>
          <AppRouter />
        </I18nProvider>
      </ThemeProvider>
    </AppConfigProvider>
  );
}
