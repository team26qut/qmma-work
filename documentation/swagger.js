import swaggerAutogen from 'swagger-autogen';

const doc = {
  info: {
    title: 'QMMA API',
    description: 'QMMA API — User, Data, Files, and Error endpoints'
  },
  host: 'localhost:5001'
};

const outputFile = './documentation/swagger-output.json';
const routes = [
    './routes/data.js',
    './routes/errors.js',
    './routes/files.js',
    './routes/user.js',
];

swaggerAutogen()(outputFile, routes, doc);
