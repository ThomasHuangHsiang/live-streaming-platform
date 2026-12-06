import { useTracks, GridLayout, ParticipantTile } from "@livekit/components-react";
import { Track } from "livekit-client";

// The role is stored in the LiveKit token metadata by the backend.
function roleOf(participant) {
  try {
    return JSON.parse(participant.metadata || "{}").role;
  } catch {
    return null;
  }
}

// Shows the camera and screen-share tracks of the host and co-streamers in a grid.
// children are rendered on top of the video (donation, ad and reaction overlays).
export default function StageView({ children }) {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  ).filter((t) => ["host", "costreamer"].includes(roleOf(t.participant)));

  return (
    <div className="stage-container">
      <GridLayout tracks={tracks}>
        <ParticipantTile />
      </GridLayout>

      <div className="stage-overlay">{children}</div>
    </div>
  );
}
