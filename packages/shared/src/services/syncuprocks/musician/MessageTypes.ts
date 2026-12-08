export enum MessageDataType {
	RTCSessionDescription = 'RTCSessionDescription',
	RTCIceCandidate = 'RTCIceCandidate',
	Text = 'Text'
}

export type MessageData =
	|{type: MessageDataType.RTCSessionDescription, value: RTCSessionDescriptionInit}
	|{type: MessageDataType.RTCIceCandidate, value: RTCIceCandidateInit}
	|{type: MessageDataType.Text, value: string}

export interface Message {
	toUserId: string;
	toUserConnectionIdentifier: string;
	fromUserId: string;
	fromUserConnectionIdentifier: string;
	fromUsername: string;
	sentUtc: number;
	messageData: MessageData;
}
