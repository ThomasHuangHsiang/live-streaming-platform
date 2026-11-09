import { useTracks, GridLayout, ParticipantTile } from "@livekit/components-react";
import { Track } from "livekit-client";

function roleOf(participant) {
  try {
    return JSON.parse(participant.metadata || "{}").role;
  } catch {
    return null;
  }
}

export default function StageView({ children }) {
  const tracks = useTracks(
    [{ source: Track.Source.Camera, withPlaceholder: true }],
    { onlySubscribed: false }
  ).filter((t) => ["host", "costreamer"].includes(roleOf(t.participant)));

  return (
    <div className="stage">
      <GridLayout tracks={tracks}>
        <ParticipantTile />
      </GridLayout>
      {children}  {/* 之後打賞動畫會放在這裡，疊在畫面上 */}
    </div>
  );
}