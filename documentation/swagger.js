import swaggerAutogen from 'swagger-autogen';

const doc = {
  info: {
    title: 'TP API',
    description: 'Description'
  },
  host: 'https://api.tp.edu.au'
};

const outputFile = './docs/swagger-output.json';
const routes = [
    './routes/aita.js',
    './routes/assessment.js',
    './routes/calendar.js',
    './routes/classroom.js',
    './routes/deploy.js',
    './routes/email.js',
    './routes/errors.js',
    // './routes/forms.js', // Causing an out of memory error, something is fucked in this
    './routes/oauth.js',
    './routes/sms.js',
    './routes/student.js',
    './routes/system.js',
    './routes/trainer.js',
    './routes/user.js',
    './routes/whs.js',
    './routes/workflow.js',
];

swaggerAutogen()(outputFile, routes, doc);