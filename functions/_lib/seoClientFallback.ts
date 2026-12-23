const knownCrawlerPattern =
	/bot|crawler|spider|slurp|mediapartners|facebookexternalhit|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp|applebot|bingpreview|curl|wget|headless|lighthouse|python-requests|go-http-client/i;

export function isPrefetchRequest(request: Request): boolean {
	const purpose = [
		request.headers.get("sec-purpose") || "",
		request.headers.get("purpose") || "",
		request.headers.get("x-moz") || "",
	].join(",");
	return /\bprefetch\b/i.test(purpose);
}

export function shouldServeClientFallbackOnRetryableSeo(request: Request): boolean {
	if (isPrefetchRequest(request)) return true;
	const userAgent = request.headers.get("user-agent") || "";
	if (!userAgent || knownCrawlerPattern.test(userAgent)) return false;
	return request.headers.get("sec-fetch-mode") === "navigate"
		&& request.headers.get("sec-fetch-dest") === "document";
}
