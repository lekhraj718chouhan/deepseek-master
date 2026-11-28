import mongoose from "mongoose";

const UserScheme = new mongoose.Schema(
    {
        _id: {type: String, required: true},
        name: {type: String, required: true},
        email: {type: String, required: true},
        image: {type: String, required: true}
    },
    {timestamps: true}
);

const User = mongoose.model.User || mongoose.model("User", UserScheme)

export default User;