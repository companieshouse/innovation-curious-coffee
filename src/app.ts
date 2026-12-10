import bodyParser from 'body-parser';
import express from 'express';
import flash from 'connect-flash';
import mongoose from 'mongoose';
import path from 'path';
import session from 'express-session';
import validator from 'express-validator';

import config from './config';
import connect from './db';
import routes from './routes';

const app = express();
const port = config.app.port;

app.set('view engine', 'pug');
app.set('views', path.join(__dirname, '/views'));
app.locals.basePath = config.app.basePath;

app.use(bodyParser.urlencoded({
    extended: true
}));

app.use(bodyParser.json());

app.use(validator());

app.use(config.app.basePath, express.static(path.join(__dirname + '/public'), { redirect: false }));

app.use(session({secret: 'curious', resave: false, saveUninitialized: true}));

app.use(function(req, res, next) {

    res.locals.session = req.session;
    next();
});

app.use(flash());

console.log("Connecting to mongo")
connect();

app.use(config.app.basePath, routes);
console.log(`Port: ${port}`)
app.listen(port, () => {
    console.log('Listening on port ' + port);
});

export default app;
