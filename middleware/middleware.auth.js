import { gettoken } from "../services/auth.service.js";

const isAuthenticated = async (req, res, next) => {
    try {
        let token;

        // 1. Check browser cookie
        if (req.cookies?.token) {
            token = req.cookies.token;
        }

        // 2. Check Authorization Bearer header
        else if (req.headers.authorization?.startsWith("Bearer ")) {
            token = req.headers.authorization.split(" ")[1];
        }

        // 3. Check if token exists
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Authentication required. Token missing."
            });
        }

        // 4. Verify token using service
        const result = await gettoken(token);

        // 5. Attach decoded user information to request
        req.user = result.user;

        // 6. Continue to next middleware/controller
        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired authentication token"
        });
    }
};

export {isAuthenticated}