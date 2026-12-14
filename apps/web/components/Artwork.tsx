import Image from "next/image";
import floor from "@tusochi/tokens/photos/dancefloor.jpg";
import sunset from "@tusochi/tokens/photos/sunset.jpg";
import stage from "@tusochi/tokens/photos/stage.jpg";
import lounge from "@tusochi/tokens/photos/lounge.jpg";
const photos = [floor, sunset, stage, floor, stage, lounge];
export function Artwork({
  index = 0,
  photo,
}: {
  index?: number;
  photo?: string;
}) {
  return (
    <div className="artwork" aria-hidden="true">
      <Image
        src={photo ?? photos[index % photos.length] ?? floor}
        unoptimized={!!photo}
        alt=""
        fill
        sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 560px"
        style={{ objectFit: "cover" }}
      />
    </div>
  );
}
