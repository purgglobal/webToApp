const API_MAPPINGS = {
  fetch: {
    target: "fetch",
    status: "compatible",
    message: "Keep fetch; configure Expo networking and permissions as needed.",
  },
  localStorage: {
    target: "@react-native-async-storage/async-storage",
    status: "manual",
    message: "Replace synchronous localStorage access with asynchronous AsyncStorage calls.",
  },
  sessionStorage: {
    target: "@react-native-async-storage/async-storage",
    status: "manual",
    message: "Replace sessionStorage access with AsyncStorage or explicit in-memory state.",
  },
  alert: {
    target: "react-native Alert",
    status: "manual",
    message: "Replace alert() with React Native Alert.alert().",
  },
  confirm: {
    target: "react-native Alert",
    status: "unsupported",
    message: "confirm() requires an explicit native confirmation flow.",
  },
  prompt: {
    target: "react-native TextInput",
    status: "unsupported",
    message: "prompt() requires a native dialog or input screen.",
  },
  document: {
    target: "WebView or native equivalent",
    status: "unsupported",
    message: "document DOM access must be moved to a restricted WebView or native UI.",
  },
  window: {
    target: "WebView or native equivalent",
    status: "unsupported",
    message: "window browser APIs must be mapped to React Native or a restricted WebView.",
  },
};

export function mapBrowserApis(webApis) {
  return [...new Set(webApis)].map((api) => ({
    api,
    ...(API_MAPPINGS[api] ?? {
      target: "manual native review",
      status: "unsupported",
      message: `Browser API "${api}" has no automatic native mapping.`,
    }),
  }));
}
