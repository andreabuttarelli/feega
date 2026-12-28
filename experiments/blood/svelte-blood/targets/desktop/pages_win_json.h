#pragma once
#include <cmath>
#include <cstddef>
#include <cstdlib>
#include <string>
#include <utility>
#include <vector>

namespace feega_json {

struct Value {
    enum Kind { Null, Bool, Number, String, Array, Object } kind = Null;
    bool boolean = false;
    double number = 0.0;
    std::string string;
    std::vector<Value> array;
    std::vector<std::pair<std::string, Value>> object;

    const Value *find(const std::string &key) const {
        if (kind != Object) { return nullptr; }
        for (const auto &item : object) {
            if (item.first == key) { return &item.second; }
        }
        return nullptr;
    }
};

class Parser {
public:
    explicit Parser(const std::string &text) : text_(text) {}

    bool parse(Value &out) {
        skip();
        if (!value(out)) { return false; }
        skip();
        return pos_ == text_.size();
    }

private:
    const std::string &text_;
    size_t pos_ = 0;

    void skip() {
        while (pos_ < text_.size()) {
            char c = text_[pos_];
            if (c == ' ' || c == '\t' || c == '\n' || c == '\r') { pos_++; }
            else { break; }
        }
    }

    bool take(char c) {
        if (pos_ < text_.size() && text_[pos_] == c) { pos_++; return true; }
        return false;
    }

    bool literal(const char *word) {
        size_t n = 0;
        while (word[n] != '\0') { n++; }
        if (pos_ + n > text_.size() || text_.compare(pos_, n, word) != 0) { return false; }
        pos_ += n;
        return true;
    }

    static void appendUtf8(std::string &out, unsigned code) {
        if (code < 0x80) {
            out.push_back(static_cast<char>(code));
        } else if (code < 0x800) {
            out.push_back(static_cast<char>(0xC0 | (code >> 6)));
            out.push_back(static_cast<char>(0x80 | (code & 0x3F)));
        } else if (code < 0x10000) {
            out.push_back(static_cast<char>(0xE0 | (code >> 12)));
            out.push_back(static_cast<char>(0x80 | ((code >> 6) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | (code & 0x3F)));
        } else {
            out.push_back(static_cast<char>(0xF0 | (code >> 18)));
            out.push_back(static_cast<char>(0x80 | ((code >> 12) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | ((code >> 6) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | (code & 0x3F)));
        }
    }

    static int hexDigit(char c) {
        if (c >= '0' && c <= '9') { return c - '0'; }
        if (c >= 'a' && c <= 'f') { return c - 'a' + 10; }
        if (c >= 'A' && c <= 'F') { return c - 'A' + 10; }
        return -1;
    }

    bool hex4(unsigned &out) {
        if (pos_ + 4 > text_.size()) { return false; }
        unsigned value = 0;
        for (int i = 0; i < 4; i++) {
            int d = hexDigit(text_[pos_ + i]);
            if (d < 0) { return false; }
            value = (value << 4) | static_cast<unsigned>(d);
        }
        pos_ += 4;
        out = value;
        return true;
    }

    bool quoted(std::string &out) {
        if (!take('"')) { return false; }
        out.clear();
        while (pos_ < text_.size()) {
            unsigned char c = static_cast<unsigned char>(text_[pos_++]);
            if (c == '"') { return true; }
            if (c < 0x20) { return false; }
            if (c != '\\') { out.push_back(static_cast<char>(c)); continue; }
            if (pos_ >= text_.size()) { return false; }
            char e = text_[pos_++];
            if (e == '"' || e == '\\' || e == '/') { out.push_back(e); }
            else if (e == 'b') { out.push_back('\b'); }
            else if (e == 'f') { out.push_back('\f'); }
            else if (e == 'n') { out.push_back('\n'); }
            else if (e == 'r') { out.push_back('\r'); }
            else if (e == 't') { out.push_back('\t'); }
            else if (e == 'u') {
                unsigned code = 0;
                if (!hex4(code)) { return false; }
                if (code >= 0xD800 && code <= 0xDBFF) {
                    if (pos_ + 2 > text_.size() || text_[pos_] != '\\' || text_[pos_ + 1] != 'u') { return false; }
                    pos_ += 2;
                    unsigned low = 0;
                    if (!hex4(low)) { return false; }
                    if (low < 0xDC00 || low > 0xDFFF) { return false; }
                    code = 0x10000 + ((code - 0xD800) << 10) + (low - 0xDC00);
                }
                appendUtf8(out, code);
            } else {
                return false;
            }
        }
        return false;
    }

    bool number(Value &out) {
        size_t start = pos_;
        bool neg = take('-');
        if (pos_ >= text_.size() || text_[pos_] < '0' || text_[pos_] > '9') { return false; }
        double value = 0.0;
        while (pos_ < text_.size() && text_[pos_] >= '0' && text_[pos_] <= '9') {
            value = value * 10.0 + (text_[pos_] - '0');
            pos_++;
        }
        int scale = 0;
        if (take('.')) {
            bool any = false;
            while (pos_ < text_.size() && text_[pos_] >= '0' && text_[pos_] <= '9') {
                value = value * 10.0 + (text_[pos_] - '0');
                scale++;
                any = true;
                pos_++;
            }
            if (!any) { return false; }
        }
        int exponent = 0;
        if (pos_ < text_.size() && (text_[pos_] == 'e' || text_[pos_] == 'E')) {
            pos_++;
            bool eneg = false;
            if (pos_ < text_.size() && (text_[pos_] == '+' || text_[pos_] == '-')) {
                eneg = text_[pos_] == '-';
                pos_++;
            }
            if (pos_ >= text_.size() || text_[pos_] < '0' || text_[pos_] > '9') { return false; }
            while (pos_ < text_.size() && text_[pos_] >= '0' && text_[pos_] <= '9') {
                exponent = exponent * 10 + (text_[pos_] - '0');
                pos_++;
            }
            if (eneg) { exponent = -exponent; }
        }
        if (pos_ == start) { return false; }
        double result = value * std::pow(10.0, static_cast<double>(exponent - scale));
        out.kind = Value::Number;
        out.number = neg ? -result : result;
        return true;
    }

    bool array(Value &out) {
        if (!take('[')) { return false; }
        out.kind = Value::Array;
        out.array.clear();
        skip();
        if (take(']')) { return true; }
        while (true) {
            Value item;
            skip();
            if (!value(item)) { return false; }
            out.array.push_back(std::move(item));
            skip();
            if (take(',')) { continue; }
            if (take(']')) { return true; }
            return false;
        }
    }

    bool object(Value &out) {
        if (!take('{')) { return false; }
        out.kind = Value::Object;
        out.object.clear();
        skip();
        if (take('}')) { return true; }
        while (true) {
            std::string key;
            skip();
            if (!quoted(key)) { return false; }
            skip();
            if (!take(':')) { return false; }
            Value item;
            skip();
            if (!value(item)) { return false; }
            out.object.emplace_back(std::move(key), std::move(item));
            skip();
            if (take(',')) { continue; }
            if (take('}')) { return true; }
            return false;
        }
    }

    bool value(Value &out) {
        skip();
        if (pos_ >= text_.size()) { return false; }
        char c = text_[pos_];
        if (c == '"') {
            out.kind = Value::String;
            return quoted(out.string);
        }
        if (c == '{') { return object(out); }
        if (c == '[') { return array(out); }
        if (c == 't') {
            if (!literal("true")) { return false; }
            out.kind = Value::Bool;
            out.boolean = true;
            return true;
        }
        if (c == 'f') {
            if (!literal("false")) { return false; }
            out.kind = Value::Bool;
            out.boolean = false;
            return true;
        }
        if (c == 'n') {
            if (!literal("null")) { return false; }
            out.kind = Value::Null;
            return true;
        }
        return number(out);
    }
};

inline bool parse(const std::string &text, Value &out) {
    Parser parser(text);
    return parser.parse(out);
}

inline std::string quote(const std::string &text) {
    std::string out;
    out.push_back('"');
    for (size_t i = 0; i < text.size(); i++) {
        unsigned char c = static_cast<unsigned char>(text[i]);
        if (c == '"') { out += "\\\""; }
        else if (c == '\\') { out += "\\\\"; }
        else if (c == '\b') { out += "\\b"; }
        else if (c == '\f') { out += "\\f"; }
        else if (c == '\n') { out += "\\n"; }
        else if (c == '\r') { out += "\\r"; }
        else if (c == '\t') { out += "\\t"; }
        else if (c < 0x20) {
            static const char digits[] = "0123456789abcdef";
            out += "\\u00";
            out.push_back(digits[(c >> 4) & 0xF]);
            out.push_back(digits[c & 0xF]);
        } else {
            out.push_back(static_cast<char>(c));
        }
    }
    out.push_back('"');
    return out;
}

}
