import {check} from 'express-validator';

const validation = [
    check('email', 'Please enter a valid email address').isEmail()
];

export = validation;