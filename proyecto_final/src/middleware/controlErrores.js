import winston from 'winston';
import multer from 'multer';
import { errorLogPath, enVercel } from './logPaths.js';

const logger = winston.createLogger({
  level: 'error',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console(),
    ...(enVercel ? [] : [new winston.transports.File({ filename: errorLogPath })])
  ]
});

/**
 * Registra los errores y devuelve una respuesta sin exponer errores internos.
 * @param {Error} err Error producido al procesar la solicitud.
 * @param {Object} req Solicitud HTTP.
 * @param {Object} res Respuesta HTTP.
 * @param {Function} next Siguiente middleware de errores.
 */
const controlErrores = (err, req, res, next) => {
  logger.error({
    mensaje: err.message,
    stack: err.stack,
    metodo: req.method,
    url: req.originalUrl
  });

  const estado = err instanceof multer.MulterError
    ? (err.code === 'LIMIT_FILE_SIZE' ? 413 : 400)
    : err.statusCode || 500;

  res.status(estado).json({
    mensaje: estado >= 500 ? 'Error interno del servidor'
      : err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
        ? 'El archivo supera el límite de 5 MiB'
        : err.message
  });
};

export default controlErrores;