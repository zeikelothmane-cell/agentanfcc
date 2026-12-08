import UIKit
import Vision

enum NativeOCR {
    struct Line {
        let text: String
        let rect: CGRect
        let confidence: Float
        var x: CGFloat { rect.midX }
        var y: CGFloat { 1 - rect.midY }
    }

    static func payload(front: UIImage, back: UIImage) -> [String: Any] {
        guard let f = prepared(front), let b = prepared(back),
              let frontData = f.jpegData(compressionQuality: 0.85), let backData = b.jpegData(compressionQuality: 0.85) else {
            return ["error": "Impossible de préparer les photos. Reprenez le scan."]
        }
        let supported = (try? VNRecognizeTextRequest().supportedRecognitionLanguages()) ?? []
        let arabic = supported.first(where: { $0 == "ar" || $0.hasPrefix("ar-") })
        let french = supported.first(where: { $0 == "fr" || $0.hasPrefix("fr-") }) ?? "fr-FR"
        var fields = [String: String]()
        if let image = f.cgImage {
            let latin = lines(image, languages: [french])
            let fr = names(latin, arabic: false)
            fields["first"] = fr.first
            fields["last"] = fr.last
            let candidates = Set(latin.filter { $0.y > 0.78 && $0.x < 0.43 }
                .flatMap { matches(#"(?i)(?<![\p{L}\d])[A-Z]{1,2}[ \t]*[0-9]{4,8}(?![\p{L}\d])"#, $0.text) }
                .map { $0.replacingOccurrences(of: "\\s", with: "", options: .regularExpression).uppercased() })
            if candidates.count == 1 { fields["cin"] = candidates.first }
            if let arabic {
                let ar = names(lines(image, languages: [arabic]), arabic: true)
                fields["firstAr"] = ar.first
                fields["lastAr"] = ar.last
            }
        }
        if let image = b.cgImage {
            let reading = lines(image, languages: [arabic, french].compactMap { $0 })
            if let exact = address(reading) { fields["address"] = exact }
        }
        return ["fields": fields, "arabic": arabic != nil, "front": frontData.base64EncodedString(), "back": backData.base64EncodedString()]
    }

    private static func prepared(_ image: UIImage) -> UIImage? {
        let maxSide = max(image.size.width, image.size.height)
        guard maxSide > 0 else { return nil }
        let scale = min(1, 2200 / maxSide)
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: size, format: format).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
    }

    private static func lines(_ image: CGImage, languages: [String]) -> [Line] {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = languages
        request.usesLanguageCorrection = false
        do { try VNImageRequestHandler(cgImage: image, orientation: .up).perform([request]) }
        catch { return [] }
        return (request.results ?? []).compactMap { observation in
            guard let match = observation.topCandidates(1).first, match.confidence >= 0.50 else { return nil }
            return Line(text: match.string.trimmingCharacters(in: .whitespacesAndNewlines),
                        rect: observation.boundingBox, confidence: match.confidence)
        }
    }

    private static func names(_ lines: [Line], arabic: Bool) -> (first: String?, last: String?) {
        let alphabet = arabic ? #"^[\p{Arabic}][\p{Arabic} ’'\-]{1,74}$"# : #"^[\p{Latin}][\p{Latin} ’'\-]{1,74}$"#
        let headers = #"(?i)royaume|maroc|carte|nationale|identit|naissance|valable|^né|المملك|المغرب|بطاق|وطنية|الوطن|التعر|تعريف|الاسم|النسب|تاريخ|ازداد|مزدا|صالحة"#
        let valid = lines.filter {
            (arabic ? $0.x > 0.61 : ($0.x > 0.30 && $0.x < 0.66)) && $0.y > 0.17 && $0.y < 0.44 &&
            !matches(alphabet, $0.text).isEmpty && matches(headers, $0.text).isEmpty
        }.sorted { $0.y < $1.y }
        let pair = valid.count == 2 ? valid : []
        guard pair.count == 2, pair[1].y - pair[0].y > 0.037 else { return (nil, nil) }
        return (pair[0].text, pair[1].text)
    }

    private static func address(_ lines: [Line]) -> String? {
        let label = #"(?i)(?:\bAdresse\b|العنوان)\s*[:：-]?\s*"#
        let candidates = lines.filter { $0.y >= 0.35 && $0.y < 0.65 && !matches(label, $0.text).isEmpty }
        for line in candidates {
            let text = line.text.replacingOccurrences(of: label, with: "", options: .regularExpression)
                .trimmingCharacters(in: .whitespacesAndNewlines)
            if text.count >= 7, text.range(of: #"[\p{L}]{2}"#, options: .regularExpression) != nil,
               matches(#"<<|[0-9]{6,}|(?i:fils de|fille de|état civil)|الحالة المدنية"#, text).isEmpty { return text }
        }
        return nil
    }

    private static func matches(_ pattern: String, _ value: String) -> [String] {
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return [] }
        return regex.matches(in: value, range: NSRange(value.startIndex..., in: value)).compactMap {
            Range($0.range, in: value).map { String(value[$0]) }
        }
    }
}
