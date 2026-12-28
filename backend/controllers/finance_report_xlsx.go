package controllers

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"fmt"
	"strings"
	"time"

	"jalcode-api/models"
)

// Penulis .xlsx minimal (Office Open XML) tanpa dependensi tambahan: cukup untuk tabel
// berisi teks, angka rupiah, dan tanggal yang langsung bisa diolah di Excel/Google Sheets.

// Indeks gaya sel (urutan cellXfs di xlsxStyles).
const (
	xsNormal    = 0
	xsBold      = 1
	xsMoney     = 2
	xsBoldMoney = 3
	xsDate      = 4
	xsTitle     = 5
	xsMuted     = 6
	xsHeader    = 7
)

type xlsxCell struct {
	text  string
	num   float64
	isNum bool
	style int
}

func xText(s string) xlsxCell           { return xlsxCell{text: s} }
func xStyled(s string, st int) xlsxCell { return xlsxCell{text: s, style: st} }
func xMoney(v int64) xlsxCell           { return xlsxCell{num: float64(v), isNum: true, style: xsMoney} }
func xBoldMoney(v int64) xlsxCell       { return xlsxCell{num: float64(v), isNum: true, style: xsBoldMoney} }
func xNum(v float64) xlsxCell           { return xlsxCell{num: v, isNum: true} }

// xDate: tanggal sebagai nomor seri Excel (hari sejak 30 Des 1899) bergaya tanggal.
func xDate(iso string) xlsxCell {
	t, err := time.Parse("2006-01-02", iso)
	if err != nil {
		return xText(iso)
	}
	base := time.Date(1899, 12, 30, 0, 0, 0, 0, time.UTC)
	return xlsxCell{num: t.Sub(base).Hours() / 24, isNum: true, style: xsDate}
}

type xlsxSheet struct {
	name   string
	widths []float64
	rows   [][]xlsxCell
}

func (s *xlsxSheet) add(cells ...xlsxCell) { s.rows = append(s.rows, cells) }
func (s *xlsxSheet) blank()                { s.rows = append(s.rows, nil) }

func xlsxCol(i int) string {
	name := ""
	for i++; i > 0; i = (i - 1) / 26 {
		name = string(rune('A'+(i-1)%26)) + name
	}
	return name
}

func xmlEscape(s string) string {
	var b bytes.Buffer
	_ = xml.EscapeText(&b, []byte(s))
	return b.String()
}

func (s *xlsxSheet) xml() string {
	var b strings.Builder
	b.WriteString(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`)
	if len(s.widths) > 0 {
		b.WriteString("<cols>")
		for i, w := range s.widths {
			fmt.Fprintf(&b, `<col min="%d" max="%d" width="%.1f" customWidth="1"/>`, i+1, i+1, w)
		}
		b.WriteString("</cols>")
	}
	b.WriteString("<sheetData>")
	for r, row := range s.rows {
		fmt.Fprintf(&b, `<row r="%d">`, r+1)
		for c, cell := range row {
			ref := fmt.Sprintf("%s%d", xlsxCol(c), r+1)
			switch {
			case cell.isNum:
				fmt.Fprintf(&b, `<c r="%s" s="%d"><v>%s</v></c>`, ref, cell.style, strings.TrimRight(strings.TrimRight(fmt.Sprintf("%.4f", cell.num), "0"), "."))
			case cell.text != "":
				fmt.Fprintf(&b, `<c r="%s" s="%d" t="inlineStr"><is><t xml:space="preserve">%s</t></is></c>`, ref, cell.style, xmlEscape(cell.text))
			case cell.style != 0:
				fmt.Fprintf(&b, `<c r="%s" s="%d"/>`, ref, cell.style)
			}
		}
		b.WriteString("</row>")
	}
	b.WriteString("</sheetData></worksheet>")
	return b.String()
}

const xlsxStyles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;Rp&quot; #,##0;-&quot;Rp&quot; #,##0"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>
<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF0B1B33"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF5B6B82"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF2F7"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

func writeXLSX(sheets []*xlsxSheet) ([]byte, error) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	files := map[string]string{}
	var ct, wbSheets, wbRels strings.Builder
	for i, s := range sheets {
		n := i + 1
		files[fmt.Sprintf("xl/worksheets/sheet%d.xml", n)] = s.xml()
		fmt.Fprintf(&ct, `<Override PartName="/xl/worksheets/sheet%d.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`, n)
		fmt.Fprintf(&wbSheets, `<sheet name="%s" sheetId="%d" r:id="rId%d"/>`, xmlEscape(s.name), n, n)
		fmt.Fprintf(&wbRels, `<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet%d.xml"/>`, n, n)
	}
	styleID := len(sheets) + 1
	files["[Content_Types].xml"] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
		`<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
		`<Default Extension="xml" ContentType="application/xml"/>` +
		`<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
		`<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
		ct.String() + `</Types>`
	files["_rels/.rels"] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
		`<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
		`</Relationships>`
	files["xl/workbook.xml"] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
		`<sheets>` + wbSheets.String() + `</sheets></workbook>`
	files["xl/_rels/workbook.xml.rels"] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` + wbRels.String() +
		fmt.Sprintf(`<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`, styleID) +
		`</Relationships>`
	files["xl/styles.xml"] = xlsxStyles

	order := []string{"[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml"}
	for i := range sheets {
		order = append(order, fmt.Sprintf("xl/worksheets/sheet%d.xml", i+1))
	}
	for _, name := range order {
		w, err := zw.Create(name)
		if err != nil {
			return nil, err
		}
		if _, err := w.Write([]byte(files[name])); err != nil {
			return nil, err
		}
	}
	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

var reportTxTypeLabel = map[string]string{models.TxIncome: "Pemasukan", models.TxExpense: "Pengeluaran", models.TxTransfer: "Pindah saldo"}

var idMonths = []string{"Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"}

func idMonthLabel(month string) string {
	t, err := time.Parse("2006-01", month)
	if err != nil {
		return month
	}
	return fmt.Sprintf("%s %d", idMonths[t.Month()-1], t.Year())
}

func monthlyReportXLSX(rep monthlyReport) ([]byte, error) {
	sum := &xlsxSheet{name: "Ringkasan", widths: []float64{36, 22, 22, 22, 22}}
	sum.add(xStyled("Laporan Keuangan "+idMonthLabel(rep.Month), xsTitle))
	status := "Sementara (bulan belum tutup buku)"
	if rep.Lock != nil {
		if at, ok := rep.Lock["locked_at"].(time.Time); ok {
			status = "Final (tutup buku " + at.Format("02/01/2006") + ")"
		}
	}
	sum.add(xStyled(fmt.Sprintf("Periode %s s.d. %s · dibuat %s · %s", rep.Start, rep.End, rep.GeneratedAt.Format("02/01/2006 15:04"), status), xsMuted))
	sum.blank()

	t := rep.Totals
	sum.add(xStyled("Laba rugi", xsHeader), xStyled("Bulan ini", xsHeader), xStyled("Bulan lalu", xsHeader))
	sum.add(xText("Pendapatan usaha"), xMoney(t.Income), xMoney(rep.Previous.Income))
	sum.add(xText("Biaya usaha"), xMoney(t.Expense), xMoney(rep.Previous.Expense))
	sum.add(xStyled("Laba bersih", xsBold), xBoldMoney(t.Profit), xBoldMoney(rep.Previous.Profit))
	sum.add(xText("Setoran modal (bukan pendapatan)"), xMoney(t.CapitalIn), xMoney(rep.Previous.CapitalIn))
	sum.add(xText("Ambil pribadi / prive (bukan biaya)"), xMoney(t.OwnerDraw), xMoney(rep.Previous.OwnerDraw))
	sum.blank()

	sum.add(xStyled("Pemasukan per kategori", xsHeader), xStyled("Jumlah", xsHeader))
	for _, c := range rep.Income {
		sum.add(xText(categoryRowLabel(c)), xMoney(c.Amount))
	}
	sum.blank()
	sum.add(xStyled("Pengeluaran per kategori", xsHeader), xStyled("Jumlah", xsHeader))
	for _, c := range rep.Expense {
		sum.add(xText(categoryRowLabel(c)), xMoney(c.Amount))
	}
	sum.blank()

	sum.add(xStyled("Rekening", xsHeader), xStyled("Saldo awal", xsHeader), xStyled("Masuk", xsHeader), xStyled("Keluar", xsHeader), xStyled("Saldo akhir", xsHeader))
	var o, in, out, cl int64
	for _, a := range rep.Accounts {
		sum.add(xText(a.Name), xMoney(a.Opening), xMoney(a.In), xMoney(a.Out), xMoney(a.Closing))
		o, in, out, cl = o+a.Opening, in+a.In, out+a.Out, cl+a.Closing
	}
	sum.add(xStyled("Total", xsBold), xBoldMoney(o), xBoldMoney(in), xBoldMoney(out), xBoldMoney(cl))
	sum.blank()

	sum.add(xStyled("Pendapatan per proyek", xsHeader), xStyled("Klien", xsHeader), xStyled("Diterima", xsHeader))
	for _, p := range rep.Projects {
		sum.add(xText(p.Title), xText(p.Client), xMoney(p.Amount))
	}
	sum.blank()

	sum.add(xStyled("Piutang per akhir bulan", xsHeader), xStyled("Proyek", xsHeader), xStyled("Jatuh tempo", xsHeader), xStyled("Nilai invoice", xsHeader), xStyled("Sisa", xsHeader))
	var piutang int64
	for _, r := range rep.Receivables {
		label := r.InvoiceNumber
		if r.Client != "" {
			label += " · " + r.Client
		}
		sum.add(xText(label), xText(r.ProjectTitle), xDate(r.DueDate), xMoney(r.Amount), xMoney(r.Remaining))
		piutang += r.Remaining
	}
	sum.add(xStyled("Total piutang", xsBold), xText(""), xText(""), xText(""), xBoldMoney(piutang))
	sum.blank()

	sum.add(xStyled("Estimasi PPh Final UMKM", xsHeader), xStyled("Jumlah", xsHeader))
	sum.add(xText("Omzet bruto (pendapatan usaha diterima)"), xMoney(asInt64(rep.Tax["omzet"])))
	sum.add(xText("Tarif"), xNum(pphFinalRate))
	sum.add(xStyled("PPh Final 0,5% (estimasi)", xsBold), xBoldMoney(asInt64(rep.Tax["pph_final"])))
	sum.add(xText("Batas setor"), xDate(fmt.Sprint(rep.Tax["due_date"])))
	sum.add(xStyled("Estimasi; pastikan dengan konsultan pajak sebelum disetor.", xsMuted))

	txs := &xlsxSheet{name: "Transaksi", widths: []float64{12, 13, 24, 40, 18, 18, 26, 20, 18, 16, 16, 16}}
	header := []string{"Tanggal", "Jenis", "Kategori", "Keterangan", "Rekening", "Ke rekening", "Proyek", "Invoice", "Anggota", "Masuk", "Keluar", "Pindah saldo"}
	hcells := make([]xlsxCell, len(header))
	for i, h := range header {
		hcells[i] = xStyled(h, xsHeader)
	}
	txs.add(hcells...)
	var tin, tout, tmove int64
	for _, x := range rep.Txs {
		row := []xlsxCell{xDate(x.Date), xText(reportTxTypeLabel[x.Type]), xText(x.CategoryLabel), xText(x.Description), xText(x.Account), xText(x.ToAccount), xText(x.Project), xText(x.Invoice), xText(x.Member)}
		blank := xText("")
		switch x.Type {
		case models.TxIncome:
			row = append(row, xMoney(x.Amount), blank, blank)
			tin += x.Amount
		case models.TxExpense:
			row = append(row, blank, xMoney(x.Amount), blank)
			tout += x.Amount
		default:
			row = append(row, blank, blank, xMoney(x.Amount))
			tmove += x.Amount
		}
		txs.add(row...)
	}
	total := []xlsxCell{xStyled("Total", xsBold)}
	for i := 0; i < 8; i++ {
		total = append(total, xText(""))
	}
	txs.add(append(total, xBoldMoney(tin), xBoldMoney(tout), xBoldMoney(tmove))...)

	return writeXLSX([]*xlsxSheet{sum, txs})
}

func asInt64(v interface{}) int64 {
	switch n := v.(type) {
	case int64:
		return n
	case int:
		return int64(n)
	case float64:
		return int64(n)
	}
	return 0
}

// categoryRowLabel: kategori uang pemilik (setoran modal, prive) ditandai agar tidak terbaca sebagai pendapatan/biaya.
func categoryRowLabel(c categoryTotal) string {
	if c.Business {
		return c.Label
	}
	return c.Label + " (di luar laba rugi)"
}
