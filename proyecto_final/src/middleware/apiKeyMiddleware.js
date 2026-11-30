/**
 * Verifica la API key enviada en el encabezado x-api-key.
 * @param {Object} req Solicitud HTTP.
 * @param {Object} res Respuesta HTTP.
 * @param {Function} next Continúa hacia la ruta protegida.
 */
export function apiKeyMiddleware(req, res, next) {
	const providedApiKey = req.get('x-api-key');
	const configuredApiKey = process.env.API_KEY;

	if (!configuredApiKey || providedApiKey !== configuredApiKey) {
		return res
			.status(401)
			.json({ mensaje: 'API key inválida o faltante' });
	}

	next();
}
