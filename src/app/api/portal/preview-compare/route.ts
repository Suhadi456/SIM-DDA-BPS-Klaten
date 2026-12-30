import { NextResponse } from "next/server";
import { getPreviousYearSubmissionForPortal } from "@/lib/repository";
import { compareTables } from "@/lib/yoy-comparator";
import type { ParsedRow } from "@/types/dda";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      code?: string;
      slug?: string;
      ddaTableId?: string;
      rowKeyColumn?: string;
      parsedHeaders?: string[];
      parsedRows?: ParsedRow[];
      thresholdPct?: number;
    };

    if (!body.code || !body.ddaTableId) {
      return NextResponse.json(
        { error: "Parameter kode akses dan ID tabel wajib diisi." },
        { status: 400 }
      );
    }

    const prev = await getPreviousYearSubmissionForPortal(
      body.code,
      body.ddaTableId,
      body.slug
    );

    if (!prev) {
      return NextResponse.json({
        hasPrevious: false,
        comparison: null,
      });
    }

    const comparison = compareTables(
      prev.baseSubmission,
      {
        row_key_column: body.rowKeyColumn ?? "",
        parsed_headers: body.parsedHeaders ?? [],
        parsed_rows: body.parsedRows ?? [],
      },
      body.thresholdPct ?? 30
    );

    return NextResponse.json({
      hasPrevious: true,
      baseYear: prev.baseYear,
      targetYear: prev.targetYear,
      noTabel: prev.noTabel,
      comparison,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal melakukan pratinjau komparasi tahun sebelumnya.",
      },
      { status: 500 }
    );
  }
}
