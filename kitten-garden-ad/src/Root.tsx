import "./index.css";
import { Composition } from "remotion";
import {
  KittenGardenAd,
  kittenGardenAdSchema,
  kittenGardenAdDefaults,
  getAdDuration,
} from "./KittenGardenAd";

const FPS = 30;

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="KittenGardenAd"
        component={KittenGardenAd}
        durationInFrames={getAdDuration(FPS)}
        fps={FPS}
        width={1920}
        height={1080}
        schema={kittenGardenAdSchema}
        defaultProps={kittenGardenAdDefaults}
      />
      <Composition
        id="KittenGardenAdVertical"
        component={KittenGardenAd}
        durationInFrames={getAdDuration(FPS)}
        fps={FPS}
        width={1080}
        height={1920}
        schema={kittenGardenAdSchema}
        defaultProps={kittenGardenAdDefaults}
      />
    </>
  );
};
