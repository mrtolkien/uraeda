import { Image, type ImageLoadEvent, Platform } from "react-native";

/** Tells a loaded picture's width over its height. A phone cannot ask it of a picture sent as data,
 * and its load event says it; on the web, the event says nothing. */
export function shapeOf(event: ImageLoadEvent, uri: string, tell: (ratio: number) => void) {
  if (Platform.OS === "web") {
    Image.getSize(uri, (width, height) => tell(width / height));
    return;
  }
  const { width, height } = event.nativeEvent.source;
  tell(width && height ? width / height : 1);
}
