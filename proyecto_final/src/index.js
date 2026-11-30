import express from 'express';
import cors from 'cors';
import https from 'https';
import { fileURLToPath, pathToFileURL } from 'node:url';
import peliculasRouter from './router/peliculasRouter.js';
import swaggerRouter from './documentation/swaggerRouter.js';
import rapidocRouter from './documentation/rapidocRouter.js';
import openapiRouter from './documentation/openapiRouter.js';
import { horarioLaboral } from './middleware/horarioLaboral.js';
import { accesos, morgan } from './middleware/logDeAccesos.js';
import { guardarArchivo, upload } from './middleware/subirArchivos.js';
import controlErrores from './middleware/controlErrores.js';
import { apiKeyMiddleware } from './middleware/apiKeyMiddleware.js';
import 'dotenv/config';
import fs from 'fs';

const app = express();
const port = process.env.PORT || 3000;

// Estos son middlewares de aplicación que se ejecuta antes de las rutas
if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
}
app.use(cors());
app.use(express.json());
app.use(
    '/swagger-assets',
    express.static(fileURLToPath(new URL('./assets', import.meta.url)))
);

// Documentación de la API
app.use('/api-docs', swaggerRouter);
app.use('/api-reference', rapidocRouter);
app.use('/api-spec', openapiRouter);
app.use(
    '/jsdoc',
    express.static(fileURLToPath(new URL('../docs', import.meta.url)))
);
if (!process.env.VERCEL) {
    app.use('/uploads', express.static('uploads'));
}
app.use(morgan(':remote-addr - :remote-user [:local-date] ":method :url HTTP/:http-version" :status :res[content-length] ":referrer" ":user-agent"', { stream: accesos }));
app.use(horarioLaboral);

// Vistas
app.set('view engine', 'pug');
app.set('views', fileURLToPath(new URL('./views', import.meta.url)));

app.get('/',(req,res,next) => {
    res.render('hola', 
        {   
            titulo1: '¡API de Películas funcionando!', 
            mensaje: 'Hecho por: Eva Contreras',
            titulo2: 'Rutas de consulta:',
            ruta1: 'GET /peliculas',
        });
});

/**
 * @swagger
 * /subir:
 *   post:
 *     tags:
 *       - Archivos
 *     summary: Subir un archivo PDF, JPEG o PNG de hasta 5 MiB
 *     description: Se comprueba la firma del archivo y se asigna un nombre único. En Vercel el almacenamiento es temporal.
 *     security:
 *       - ApiKeyAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [archivo]
 *             properties:
 *               archivo:
 *                 type: string
 *                 format: binary
 *     responses:
 *       '200':
 *         description: Archivo recibido.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 mensaje:
 *                   type: string
 *                   example: Archivo recibido
 *                 nombre:
 *                   type: string
 *                   example: 5b5e7d04-cc3e-4e51-987a-b73898d0748f.pdf
 *       '400':
 *         description: Falta el archivo o el campo es incorrecto.
 *       '401':
 *         $ref: '#/components/responses/NoAutorizado'
 *       '413':
 *         description: El archivo excede los 5 MiB.
 *       '415':
 *         description: El tipo o la firma del archivo no están permitidos.
 *       '500':
 *         $ref: '#/components/responses/ErrorInterno'
 *       '503':
 *         $ref: '#/components/responses/FueraDeHorario'
 */
app.post("/subir", apiKeyMiddleware, upload.single("archivo"), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({
            mensaje: 'Debes enviar un archivo con el campo "archivo"'
        });
    }

    const nombre = await guardarArchivo(req.file);

    res.json({
        mensaje: 'Archivo recibido',
        nombre
    });
});

// Aquí se invocan las rutas
app.use('/peliculas', apiKeyMiddleware, peliculasRouter);

app.use((req, res, next) => {
    const error = new Error(`Ruta no encontrada: ${req.method} ${req.originalUrl}`);
    error.statusCode = 404;
    next(error);
});

app.use(controlErrores);

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
    if (process.env.NODE_ENV === 'production') {
        const server = app.listen(port, () => {
            console.log(`Servidor HTTP escuchando en el puerto ${server.address().port}`);
        });
    } else {
        const options = {
            key: fs.readFileSync('./ssl/server.key'),
            cert: fs.readFileSync('./ssl/server.crt')
        };

        https.createServer(options, app).listen(port, () => {
            console.log(`Servidor escuchando en https://localhost:${port}`);
        });
    }
}

export default app;