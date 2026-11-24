import { useState } from "react";
import { Button } from "../retroui/Button";
import { Dialog } from "../retroui/Dialog";
import { Input } from "../retroui/Input";
import { Text } from "../retroui/Text";
import { useHomeActions } from "@/hooks/home/useHomeActions";
import { useRandomUsername } from "@/hooks/home/useRandomUsername";
import { Label } from "../retroui/Label";
import { useGameStoreActions, useNickname, useHomeError } from "@/hooks/global/useGameStore";

function JoinRoomButton() {
  const nickname = useNickname();
  const [roomId, setRoomId] = useState("");
  const homeError = useHomeError();
  const { setNickname } = useGameStoreActions();
  const { handleJoinRoom } = useHomeActions();
  const randomPlaceholder = useRandomUsername();

  return (
    <Dialog>
      <Dialog.Trigger asChild>
        <Button>Join Room</Button>
      </Dialog.Trigger>
      <Dialog.Content size={"auto"}>
        <Dialog.Header>
          <Text as="h5">Join Room</Text>
        </Dialog.Header>
        <div className="flex flex-col p-4 gap-4">
          <div className="flex-col gap-2">
            <Label htmlFor="roomId">Room Id</Label>
            <Input
              placeholder="Enter room id"
              id="roomId"
              value={roomId}
              onChange={(e) =>
                setRoomId(e.target.value.toUpperCase().slice(0, 8))
              }
            />
          </div>
          <div className="flex-col gap-2">
            <Label htmlFor="nickname">Nickname</Label>
            <Input
              placeholder={randomPlaceholder}
              id="nickname"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
            />
          </div>
          {homeError && (
            <Text className="text-red-500 text-sm">{homeError}</Text>
          )}
        </div>
        <Dialog.Footer>
          <Button onClick={() => handleJoinRoom(randomPlaceholder, roomId)}>
            Join
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  );
}

export default JoinRoomButton;
