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
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false }
  ).filter((t) => ["host", "costreamer"].includes(roleOf(t.participant)));

  return (
    <div className="stage-container">
      <GridLayout tracks={tracks}>
        <ParticipantTile />
      </GridLayout>

      {/* 覆蓋層：預留給未來打賞動畫或特效文字使用 */}
      <div className="stage-overlay">
        {children}
      </div>
    </div>
  );
}