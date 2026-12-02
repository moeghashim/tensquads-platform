// Shared count recording for every request path (EVD-4).
// A count is a side record. A failure of the counts database must not fail the owner's request.
import type { RequestRecord } from "@tensquads-platform/core";
import type { CountsEventType, CountsService } from "./types.js";

export async function countEvent(counts: CountsService, businessId: string, eventType: CountsEventType): Promise<void> {
	try {
		await counts.recordEvent(businessId, eventType);
	} catch (error) {
		console.warn(`Could not record the "${eventType}" count for "${businessId}".`, error);
	}
}

export async function countSubmission(
	counts: CountsService,
	businessId: string,
	submitted: RequestRecord,
): Promise<void> {
	await countEvent(counts, businessId, "request");
	if (submitted.state === "Waiting for owner" || submitted.state === "Queued") {
		await countEvent(counts, businessId, "waiting_request");
	} else if (submitted.state === "Failed") {
		await countEvent(counts, businessId, "failed_run");
	}
}
