export enum MessageDataType {
	RTCSessionDescription = 'RTCSessionDescription',
	RTCIceCandidate = 'RTCIceCandidate',
	Text = 'Text'
}

export interface RTCSessionDescriptionSignal {
	sessionId: string;
	description: RTCSessionDescriptionInit;
}

export interface RTCIceCandidateSignal {
	sessionId: string;
	candidate: RTCIceCandidateInit;
}

export type MessageData =
	|{type: MessageDataType.RTCSessionDescription, value: RTCSessionDescriptionSignal}
	|{type: MessageDataType.RTCIceCandidate, value: RTCIceCandidateSignal}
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
