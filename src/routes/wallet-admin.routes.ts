import { Router } from "express";
import {
    getWalletFeeSetting,
    listWalletAccounts,
    listWalletTransactions,
    updateWalletFeeSetting,
} from "../controllers/wallet-admin.controller.js";

const router = Router();

router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
});

router.get("/accounts", listWalletAccounts);
router.get("/transactions", listWalletTransactions);
router.route("/fee").get(getWalletFeeSetting).patch(updateWalletFeeSetting);

export default router;
