import { MessageDataType, type MessageData } from './MessageTypes';
import { getUnixTime } from 'date-fns';
import { LogError, LogInfo } from '@shared/services/Logger';

export class Messages {
	static async sendMessage(fromUserConnectionIdentifier: string, channelIdentifier: string, toUserId: string, toUserConnectionIdentifier: string, data: MessageData) {
		const summary = data.type === MessageDataType.RTCSessionDescription
			? `SDP ${data.value.description.type} (session ${data.value.sessionId})`
			: data.type === MessageDataType.RTCIceCandidate
				? `ICE candidate (session ${data.value.sessionId})`
				: `message ${data.type}`;
		const context = 'Messages::sendMessage()';
		LogInfo(
			`Sending ${summary} from connection ${fromUserConnectionIdentifier} to ${toUserId} / ${toUserConnectionIdentifier} in channel ${channelIdentifier}`,
			context
		);

		try {
			const response = await fetch(`/api/musician/jam/message/send/${encodeURIComponent(channelIdentifier)}`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					fromUserConnectionIdentifier: fromUserConnectionIdentifier,
					toUserId: toUserId,
					toUserConnectionIdentifier: toUserConnectionIdentifier,
					sentUtc: getUnixTime(new Date()),
					messageData: data
				})
			});

			if (!response.ok) {
				throw new Error(`Sending jam message failed with HTTP ${response.status}`);
			}

			LogInfo(`Sent ${summary} to ${toUserId} / ${toUserConnectionIdentifier}`, context);
		} catch (error) {
			LogError(`Failed to send ${summary} to ${toUserId} / ${toUserConnectionIdentifier}: ${error}`, context);
			throw error;
		}
	}
}
