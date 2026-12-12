import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { registerRootComponent } from 'expo';

// Skia on the web needs CanvasKit (WebAssembly) loaded before any Skia component renders.
LoadSkiaWeb({ locateFile: (file: string) => `./${file}` }).then(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const App = require('./App').default;
  registerRootComponent(App);
});
