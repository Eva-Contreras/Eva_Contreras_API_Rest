import multer from 'multer';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { randomUUID } from 'node:crypto';

const enVercel = Boolean(process.env.VERCEL);
const metadataPath = enVercel ? path.join(os.tmpdir(), 'metadata.json') : './metadata.json';
const directorio = enVercel ? os.tmpdir() : 'uploads';

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 + 1 },
    fileFilter: (req, file, callback) => {
        if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype)) {
            const error = new Error('Solo se permiten archivos PDF, JPEG y PNG');
            error.statusCode = 415;
            return callback(error);
        }
        callback(null, true);
    }
});

const obtenerFechaLocal = () => new Date().toLocaleString('es-MX', {
    dateStyle: 'short',
    timeStyle: 'medium'
});

/** Guarda los metadatos de un archivo recibido en el almacenamiento local. */
const guardarMetadata = archivo => {
    let archivos = [];

    if (fs.existsSync(metadataPath)) {
        const contenido = fs.readFileSync(metadataPath, 'utf8');
        archivos = contenido ? JSON.parse(contenido) : [];
    }

    archivos.push({
        nombre: archivo.filename,
        tipo: archivo.mimetype,
        tamaño: archivo.size,
        fechaSubida: obtenerFechaLocal(),
    });

    fs.writeFileSync(metadataPath, JSON.stringify(archivos, null, 2));
};

/**
 * Verifica la firma del archivo y lo guarda con un nombre único.
 * @param {Object} archivo Archivo procesado por Multer.
 * @returns {Promise<string>} Nombre asignado al archivo.
 */
const guardarArchivo = async archivo => {
    if (archivo.size > 5 * 1024 * 1024) {
        const error = new Error('El archivo supera el límite de 5 MiB');
        error.statusCode = 413;
        throw error;
    }
    const firmas = {
        'application/pdf': { bytes: Buffer.from('%PDF-'), extension: '.pdf' },
        'image/jpeg': { bytes: Buffer.from([0xff, 0xd8, 0xff]), extension: '.jpg' },
        'image/png': { bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), extension: '.png' }
    };
    const firma = firmas[archivo.mimetype];
    if (!firma || !archivo.buffer.subarray(0, firma.bytes.length).equals(firma.bytes)) {
        const error = new Error('El contenido del archivo no corresponde a un PDF, JPEG o PNG válido');
        error.statusCode = 415;
        throw error;
    }

    const nombre = `${randomUUID()}${firma.extension}`;
    const ruta = path.join(directorio, nombre);
    await fs.promises.writeFile(ruta, archivo.buffer, { flag: 'wx' });
    try {
        guardarMetadata({ ...archivo, filename: nombre });
    } catch (error) {
        await fs.promises.unlink(ruta);
        throw error;
    }
    return nombre;
};

export { guardarArchivo, upload };
