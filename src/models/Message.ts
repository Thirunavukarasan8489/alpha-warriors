import mongoose, { Schema, Document, Model, Types } from "mongoose";

export const MESSAGE_TYPES = [
  "welcome",
  "receipt",
  "reminder_expiry",
  "reminder_expiring",
  "reminder_expired",
  "reminder_dues",
  "reminder_absent",
  "custom",
] as const;

export type MessageType = (typeof MESSAGE_TYPES)[number];

export interface IMessage extends Document {
  gymId: Types.ObjectId;
  memberId: Types.ObjectId;
  type: MessageType;
  channel: string;
  sharedAt: Date;
  sharedBy: Types.ObjectId;
}

const MessageSchema = new Schema<IMessage>(
  {
    gymId: { type: Schema.Types.ObjectId, ref: "Gym", required: true, index: true },
    memberId: { type: Schema.Types.ObjectId, ref: "Member", required: true, index: true },
    type: {
      type: String,
      enum: [...MESSAGE_TYPES],
      required: true,
    },
    channel: { type: String, default: "whatsapp" },
    sharedAt: { type: Date, default: Date.now },
    sharedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: false }
);

MessageSchema.index({ gymId: 1, sharedAt: -1 });

// Refresh cached Mongoose model in Next.js dev HMR when new enum types are added
const existingMessageModel = mongoose.models.Message;
if (existingMessageModel) {
  const pathType = existingMessageModel.schema.path("type") as { enumValues?: string[] } | undefined;
  const existingEnums = pathType?.enumValues || [];
  if (MESSAGE_TYPES.some((t) => !existingEnums.includes(t))) {
    mongoose.deleteModel("Message");
  }
}

export const Message: Model<IMessage> =
  mongoose.models.Message || mongoose.model<IMessage>("Message", MessageSchema);

