import chai from 'chai';
import express from 'express';
import { readFileSync } from 'fs';
import { createServer, request, Server } from 'http';
import { AddressInfo } from 'net';
import path from 'path';
import sinon from 'sinon';
import mongoose from 'mongoose';
import { runInNewContext } from 'vm';

import config from '../src/config';
import * as database from '../src/db';
import Participant from '../src/participant/ParticipantModel';
import Match from '../src/models/match';
import { post as editMatch } from '../src/admin/match/edit/edit';
import * as notifications from '../src/notify/notify';

const expect = chai.expect;

interface HttpResult {
    status: number | undefined;
    body: string;
    location: string | undefined;
    cookie: string;
    contentType: string | undefined;
}

describe('application base path', function () {
    this.timeout(10000);
    let server: Server;
    let port: number;
    let sandbox: sinon.SinonSandbox;
    let originalPassword: string;

    function send(url: string, method = 'GET', body = '', cookie = ''): Promise<HttpResult> {
        return new Promise((resolve, reject) => {
            const req = request({
                hostname: '127.0.0.1',
                port,
                path: url,
                method,
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Content-Length': Buffer.byteLength(body),
                    Cookie: cookie
                }
            }, res => {
                let responseBody = '';
                res.setEncoding('utf8');
                res.on('data', chunk => responseBody += chunk);
                res.on('end', () => resolve({
                    status: res.statusCode,
                    body: responseBody,
                    location: res.headers.location,
                    cookie: (res.headers['set-cookie'] || []).map(value => value.split(';')[0]).join('; '),
                    contentType: res.headers['content-type']
                }));
            });
            req.on('error', reject);
            req.setTimeout(5000, () => req.destroy(new Error('HTTP request timed out: ' + url)));
            req.end(body);
        });
    }

    before(async function () {
        this.timeout(10000);
        const connect = sinon.stub(database, 'default').resolves();
        const listen = sinon.stub(express.application, 'listen').returns(new Server());
        let app: express.Express;
        try {
            app = (require('../src/app') as { default: express.Express }).default;
        } finally {
            connect.restore();
            listen.restore();
        }
        server = createServer(app);
        await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
        port = (server.address() as AddressInfo).port;
    });

    beforeEach(function () {
        sandbox = sinon.createSandbox();
        originalPassword = config.admin.password;
        config.admin.password = 'base-path-test';
        sandbox.stub(Participant, 'countDocuments').resolves(0);
        sandbox.stub(mongoose.Query.prototype, 'exec').resolves([]);
        sandbox.stub(Match, 'find').resolves([]);
    });

    afterEach(function () {
        sandbox.restore();
        config.admin.password = originalPassword;
    });

    after(function (done) {
        server.close(done);
    });

    async function login(): Promise<string> {
        const response = await send('/curiouscoffee/admin', 'POST', 'password=base-path-test');
        expect(response.status).to.equal(302);
        expect(response.location).to.equal('/curiouscoffee/');
        return response.cookie;
    }

    for (const url of ['/curiouscoffee', '/curiouscoffee/']) {
        it(`renders ${url} with prefixed navigation and assets`, async function () {
            const response = await send(url);
            expect(response.status).to.equal(200);
            expect(response.body).to.include('href="/curiouscoffee/bootstrap/css/bootstrap.min.css"');
            expect(response.body).to.include('href="/curiouscoffee/stylesheets/custom.css"');
            expect(response.body).to.include('href="/curiouscoffee/register"');
            expect(response.body).to.include('src="/curiouscoffee/icons/coffee.svg"');
            expect(response.body).to.include('data-base-path="/curiouscoffee"');
        });
    }

    for (const [asset, contentType] of [
        ['bootstrap/css/bootstrap.min.css', 'text/css'],
        ['stylesheets/custom.css', 'text/css'],
        ['javascripts/jquery.min.js', 'javascript'],
        ['icons/coffee.svg', 'image/svg+xml']
    ]) {
        it(`serves the prefixed ${asset} asset`, async function () {
            const response = await send('/curiouscoffee/' + asset);
            expect(response.status).to.equal(200);
            expect(response.contentType).to.include(contentType);
            expect(response.body.length).to.be.greaterThan(0);
        });
    }

    it('does not expose application routes or static assets at the host root', async function () {
        for (const url of ['/', '/register', '/admin', '/verify/token', '/stylesheets/custom.css']) {
            expect((await send(url)).status, url).to.equal(404);
        }
    });

    it('renders public pages and preserves the form action after invalid registration', async function () {
        const save = sandbox.stub(Participant.prototype, 'save');
        const find = sandbox.stub(Participant, 'findOne');
        for (const route of ['register', 'deregister', 'feedback', 'faq', 'oops']) {
            const response = await send('/curiouscoffee/' + route);
            expect(response.status, route).to.equal(200);
            expect(response.body).not.to.match(/(?:href|src|action)="\/(?!curiouscoffee(?:\/|"))/);
        }
        const invalid = await send('/curiouscoffee/register', 'POST', 'email=invalid');
        expect(invalid.status).to.equal(200);
        expect(invalid.body).to.include('Name cannot be blank');
        expect(invalid.body).to.include('action="/curiouscoffee/register"');
        expect(find.called).to.equal(false);
        expect(save.called).to.equal(false);
    });

    it('keeps login public but redirects unauthenticated nested admin requests', async function () {
        expect((await send('/curiouscoffee/admin')).status).to.equal(200);
        expect((await send('/curiouscoffee/admin/')).status).to.equal(200);
        const remove = sandbox.stub(Participant, 'deleteOne');
        for (const method of ['GET', 'POST']) {
            for (const url of ['/curiouscoffee/admin/participants/remove', '/curiouscoffee/admin/matches/edit/data/test']) {
                const response = await send(url, method);
                expect(response.status, method + ' ' + url).to.equal(302);
                expect(response.location).to.equal('/curiouscoffee/admin');
            }
        }
        expect(remove.called).to.equal(false);
    });

    it('keeps authenticated admin links, forms and chart pages under the prefix', async function () {
        const cookie = await login();
        for (const route of [
            'admin/participants/all', 'admin/participants/remove', 'admin/matches/match',
            'admin/matches/all', 'admin/matches/cleanup', 'admin/matches/email',
            'stats/dateParticipantsRegistered', 'stats/participantsByDepartment'
        ]) {
            const response = await send('/curiouscoffee/' + route, 'GET', '', cookie);
            expect(response.status, route).to.equal(200);
            expect(response.body).not.to.match(/(?:href|src|action)="\/(?!curiouscoffee(?:\/|"))/);
        }
    });

    it('renders the mounted match-edit form and serves its participant lookup', async function () {
        const cookie = await login();
        const person = { name: 'Test', email: 'test@example.test', department: 'Test department' };
        const participant = new Participant(person);
        const match = new Match({ person_1: person, person_2: person });
        sandbox.stub(Match, 'findById').resolves(match);
        const find = sandbox.stub(Participant, 'findOne').resolves(participant);
        const response = await send('/curiouscoffee/admin/matches/edit/' + match.id, 'GET', '', cookie);
        expect(response.status).to.equal(200);
        expect(response.body).to.include('action="/curiouscoffee/admin/matches/edit/' + match.id + '"');
        expect(response.body).to.include('src="/curiouscoffee/javascripts/matchEdit.js"');
        const lookup = await send('/curiouscoffee/admin/matches/edit/data/test%40example.test', 'GET', '', cookie);
        expect(lookup.status).to.equal(200);
        expect(JSON.parse(lookup.body).data).to.include(person);
        expect((find as sinon.SinonStub).calledWith({ email: participant.email })).to.equal(true);
    });

    it('sends a usable prefixed verification link and redirects registration and verification', async function () {
        const previous = { env: config.env, url: config.verify.url, signature: config.verify.signature };
        config.env = 'test';
        config.verify.url = 'https://coffee.example.test/curiouscoffee/verify/';
        config.verify.signature = 'test-signature';
        sandbox.stub(Participant, 'findOne').resolves(null);
        const save = sandbox.stub(Participant.prototype, 'save').resolves();
        const update = sandbox.stub(Participant, 'updateOne').resolves();
        const notify = sandbox.stub(notifications, 'notify');
        try {
            const response = await send('/curiouscoffee/register', 'POST',
                'name=Test&email=test%40example.test&department=Test&consent=on');
            expect(response.status).to.equal(302);
            expect(response.location).to.equal('/curiouscoffee/');
            expect(save.calledOnce).to.equal(true);
            expect(notify.calledOnce).to.equal(true);
            const params: notifications.Params = notify.firstCall.args[0];
            const token = Buffer.from('test@example.test' + config.verify.signature).toString('base64');
            expect(params.email?.body).to.include('href="' + config.verify.url + token + '"');
            const verified = await send(new URL(config.verify.url + token).pathname);
            expect(verified.status).to.equal(302);
            expect(verified.location).to.equal('/curiouscoffee/');
            expect((update as sinon.SinonStub).calledWith({ email: 'test@example.test' }, { $set: { verify: true } })).to.equal(true);
        } finally {
            config.env = previous.env;
            config.verify.url = previous.url;
            config.verify.signature = previous.signature;
        }
    });

    it('redirects an invalid verification token to the prefixed homepage', async function () {
        const signature = config.verify.signature;
        config.verify.signature = 'test-signature';
        try {
            const response = await send('/curiouscoffee/verify/' + Buffer.from('invalid').toString('base64'));
            expect(response.status).to.equal(302);
            expect(response.location).to.equal('/curiouscoffee/');
        } finally {
            config.verify.signature = signature;
        }
    });
});

describe('match edit redirects', function () {
    for (const [email, department] of [['first@example.test', 'second'], ['second@example.test', 'first']]) {
        it(`returns validation errors to the mounted match-edit page (${email})`, async function () {
            const redirect = sinon.spy();
            const req: Partial<express.Request> = {
                params: { id: 'match-id' },
                body: {
                    match1email: 'first@example.test', match1department: 'first',
                    match2email: email, match2department: department
                },
                flash: sinon.spy()
            };
            const res: Partial<express.Response> = { redirect };
            await editMatch(req as express.Request, res as express.Response);
            expect(redirect.calledWith('/curiouscoffee/admin/matches/edit/match-id')).to.equal(true);
        });
    }
});

describe('browser request URLs', function () {
    function runScript(file: string): { getJSON: sinon.SinonStub; changes: Array<(this: { value: string }) => void> } {
        const changes: Array<(this: { value: string }) => void> = [];
        const getJSON = sinon.stub().returns({ done: sinon.stub() });
        const $ = Object.assign(() => ({
            ready: (callback: () => void) => callback(),
            on: (_event: string, callback: (this: { value: string }) => void) => changes.push(callback)
        }), { getJSON });
        runInNewContext(readFileSync(path.join(__dirname, '../src/public/javascripts', file), 'utf8'), {
            $, document: { body: { dataset: { basePath: '/curiouscoffee' } } },
            console: { log: () => undefined }
        });
        return { getJSON, changes };
    }

    for (const [script, endpoint] of [
        ['date-registered.js', 'dateParticipantsRegistered'],
        ['participants-by-department.js', 'participantsByDepartment']
    ]) {
        it(`requests the prefixed ${endpoint} data endpoint`, function () {
            const { getJSON } = runScript(script);
            expect(getJSON.firstCall.args[0].url).to.equal('/curiouscoffee/stats/' + endpoint + '/data');
        });
    }

    it('requests the mounted match-edit data route with an encoded email segment', function () {
        const { getJSON, changes } = runScript('matchEdit.js');
        expect(changes).to.have.length(2);
        for (const change of changes) {
            change.call({ value: 'coffee+test/example@example.test' });
        }
        expect(getJSON.callCount).to.equal(2);
        for (const call of getJSON.getCalls()) {
            expect(call.args[0].url).to.equal(
                '/curiouscoffee/admin/matches/edit/data/coffee%2Btest%2Fexample%40example.test'
            );
        }
    });
});
