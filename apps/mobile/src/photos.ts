const dancefloor = require("@tusochi/tokens/photos/dancefloor.jpg");
const sunset = require("@tusochi/tokens/photos/sunset.jpg");
const stage = require("@tusochi/tokens/photos/stage.jpg");
export const loungePhoto = require("@tusochi/tokens/photos/lounge.jpg");
const photos = [dancefloor, sunset, stage, dancefloor, stage, loungePhoto];
export function eventPhoto(index = 0) {
  return photos[index % photos.length] ?? dancefloor;
}
