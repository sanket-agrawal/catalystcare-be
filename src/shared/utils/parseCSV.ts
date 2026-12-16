import fs from "fs";
import csv from "csv-parser";
import { Readable } from "stream";
import ApiError from "./ApiError";
import { isValidEmail } from "./email";

export { isValidEmail };

const parseCSVStream = (stream: NodeJS.ReadableStream): Promise<string[]> =>
  new Promise((resolve, reject) => {
    const emails: string[] = [];
    let settled = false;
    let hasEmailColumn = false;

    let parser: ReturnType<typeof csv> | undefined;

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      parser?.destroy();
      if ("destroy" in stream && typeof stream.destroy === "function") {
        stream.destroy();
      }
      reject(err);
    };

    parser = stream.pipe(
      csv({
        mapHeaders: ({ header }) =>
          header
            .replace(/^\uFEFF/, "")
            .trim()
            .toLowerCase(),
      })
    );

    parser
      .on("headers", (headers: string[]) => {
        if (!headers.includes("email")) {
          fail(new ApiError(400, "CSV must contain 'email' column"));
          return;
        }
        hasEmailColumn = true;
      })
      .on("data", (row: Record<string, unknown>) => {
        if (settled) return;
        if (!hasEmailColumn && !Object.prototype.hasOwnProperty.call(row, "email")) {
          fail(new ApiError(400, "CSV must contain 'email' column"));
          return;
        }

        const rawEmail = typeof row.email === "string" ? row.email.trim().toLowerCase() : "";
        if (rawEmail && isValidEmail(rawEmail)) {
          emails.push(rawEmail);
        }
      })
      .on("end", () => {
        if (!settled) {
          settled = true;
          resolve([...new Set(emails)]);
        }
      })
      .on("error", (err: Error) => fail(err));

    stream.on("error", (err: Error) => fail(err));
  });

export const parseCSV = async (filePath: string): Promise<string[]> =>
  parseCSVStream(fs.createReadStream(filePath));

export const parseCSVBuffer = async (buffer: Buffer): Promise<string[]> =>
  parseCSVStream(Readable.from(buffer));
