import chai from 'chai';
import sinon from 'sinon';
import sinonChai from 'sinon-chai';
import {Request, Response, NextFunction} from 'express';

import validation, {checkValidation} from '../../src/feedback/validation';

const expect = chai.expect;
chai.use(sinonChai);

async function validate(feedbackModel: {email: string, feedback: string}) {
    const req = {body: {feedbackModel}} as Request;
    const res = {render: sinon.spy()} as unknown as Response;
    const next = sinon.spy();

    for (const chain of validation) {
        await chain.run(req);
    }

    checkValidation(req, res, next as unknown as NextFunction);

    return {req, res, next};
}

function singleError(path: string, msg: string) {
    return sinon.match((errors: any[]) =>
        errors.length === 1 && errors[0].path === path && errors[0].msg === msg);
}

describe("feedback/validation.ts", () => {
    describe("checkValidation", () => {
        it("re-renders the feedback page with an appropriate error when invalid data (email format) is passed to it", async () => {
            const {req, res, next} = await validate({email: "foo", feedback: "some feedback"});

            expect(next).not.to.have.been.called;
            expect(res.render).to.have.been.calledOnce;
            expect(res.render).to.have.been.calledWith("feedback", {
                feedbackModel: req.body.feedbackModel,
                errors: singleError("feedbackModel.email", "Please enter a valid email address")
            });
        });

        it("re-renders the feedback page with an appropriate error when invalid data (no feedback) is passed to it", async () => {
            const {req, res, next} = await validate({email: "foo@bar.com", feedback: ""});

            expect(next).not.to.have.been.called;
            expect(res.render).to.have.been.calledOnce;
            expect(res.render).to.have.been.calledWith("feedback", {
                feedbackModel: req.body.feedbackModel,
                errors: singleError("feedbackModel.feedback", "Please enter some feedback")
            });
        });

        it("calls next when the data is valid", async () => {
            const {res, next} = await validate({email: "foo@bar.com", feedback: "some feedback"});

            expect(res.render).not.to.have.been.called;
            expect(next).to.have.been.calledOnce;
        });
    });
});
