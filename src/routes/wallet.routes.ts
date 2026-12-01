import { Router } from "express";
import {
    createAccount,
    deposit,
    getBalance,
    getTransferQuote,
    listAccounts,
    transfer,
} from "../controllers/wallet.controller.js";

const router = Router();

router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
});

router.route("/accounts").get(listAccounts).post(createAccount);
router.route("/accounts/:accountId").get(getBalance);
router.route("/accounts/:accountId/deposits").post(deposit);
router.route("/transfers/quote").get(getTransferQuote);
router.route("/transfers").post(transfer);

export default router;
