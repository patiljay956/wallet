import { Router } from "express";
import {
    createAccount,
    deposit,
    getBalance,
    transfer,
} from "../controllers/wallet.controller.js";

const router = Router();

router.route("/accounts").post(createAccount);
router.route("/accounts/:accountId").get(getBalance);
router.route("/accounts/:accountId/deposits").post(deposit);
router.route("/transfers").post(transfer);

export default router;
