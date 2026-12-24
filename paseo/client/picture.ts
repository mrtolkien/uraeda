import { Image, type ImageLoadEvent, Platform } from "react-native";

/** Tells how many pixels a loaded picture has. A phone cannot ask it of a picture sent as data, and
 * its load event says it; on the web, the event says nothing. */
export function sizeOf(
  event: ImageLoadEvent,
  uri: string,
  tell: (width: number, height: number) => void,
) {
  if (Platform.OS === "web") {
    Image.getSize(uri, tell);
    return;
  }
  const { width, height } = event.nativeEvent.source;
  tell(width, height);
}

/** Tells a loaded picture's width over its height. */
export const shapeOf = (event: ImageLoadEvent, uri: string, tell: (ratio: number) => void) =>
  sizeOf(event, uri, (width, height) => tell(width && height ? width / height : 1));
