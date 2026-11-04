import typing
import pandas as pd
import cv2
import pytesseract
import re
import json
from abc import ABC, abstractmethod
import pdf2image as p2i
import numpy as np

ReceiptDataRow = typing.TypedDict('ReceiptDataRow', {
    "product": str,
    "cost": float,
    "discount": typing.Optional[float],
})


def to_float(value: str | None) -> float | None:
    """
    Converts a string to a float, replacing commas with dots.
    """
    return float(value.replace(',', '.').replace(' ', '')) if value is not None else None


def get_total_sum(receipt_text: str) -> float:
    """
    Extracts the total sum from the receipt text using regex
    """
    TOTAL_SUM_REGEX = r"^Suma\s+PLN\s+(?P<total>[\d,\s]+)$"
    total_sum_pattern = re.compile(TOTAL_SUM_REGEX, re.MULTILINE)
    total_sum_match = total_sum_pattern.search(receipt_text)
    return to_float(total_sum_match.group('total')) if total_sum_match else None


def pdf_to_str(pdf_path: str) -> list:
    """
    Converts a PDF file to a list of images using pdf2image.
    """
    images = p2i.convert_from_path(pdf_path)
    gray = [cv2.cvtColor(np.array(img), cv2.COLOR_RGB2GRAY) for img in images]
    return "\n".join([pytesseract.image_to_string(img, lang='pol') for img in gray])


def image_to_str(image_path: str) -> str:
    """
    Converts an image file to a string using pytesseract.
    """
    image = cv2.imread(image_path)
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    return pytesseract.image_to_string(gray, lang='pol')


class ReceiptData:
    def __init__(self, products: list[ReceiptDataRow], total: float):
        self.products = products
        self.total = total

    def to_json(self) -> str:
        return json.dumps({
            "products": self.products,
            "total": self.total
        })

    def to_csv(self) -> str:
        return pd.DataFrame(self.products).to_csv(index=False, sep=';', encoding='utf-8-sig')


class ReceiptParser(ABC):
    text = None
    regex_pattern = None

    def parse_receipt(self) -> ReceiptData:
        """
        Parses the receipt text by regex to extract product names and all it's additional info        
        """
        products: list[ReceiptDataRow] = []
        if self.regex_pattern is None:
            raise NotImplementedError("Subclasses must define a regex pattern for parsing.")

        pattern = re.compile(self.regex_pattern, re.MULTILINE)
        for match in pattern.finditer(self.text):
            products.append(self._parse_regex_group(match.groupdict()))

        return ReceiptData(products=products, total=get_total_sum(self.text))

    @abstractmethod
    def _parse_regex_group(self, data: dict[str, str]) -> ReceiptDataRow:
        pass


class LidlReceiptParser(ReceiptParser):
    def __init__(self, img_path: str, text: str | None = None):
        self.text = image_to_str(img_path) if text is None else text
        self.regex_pattern = r"^(?P<product_name>.+)\n(?P<qty>[\d,]+)([*%kg\sx]+)(?P<unit_price>[\d\.,]+)\s(?P<total_price>[\d\.,]+)\s\S\n(\s?Lidl Plus kupon (?P<discount_coupon>-[\d,\.\s]+))?(\s?Lidl Plus voucher (?P<voucher_discount>-[\d,\s\.]+))?$"

    def _parse_regex_group(self, data: dict[str, str]) -> ReceiptDataRow:
        discount_coupon = to_float(data['discount_coupon']) if data['discount_coupon'] else None
        voucher_discount = to_float(data['voucher_discount']) if data['voucher_discount'] else None
        discount = 0.0

        if discount_coupon is not None:
            discount += discount_coupon
        if voucher_discount is not None:
            discount += voucher_discount

        return ReceiptDataRow({
            "product": data['product_name'],
            "cost": to_float(data['total_price']),
            "discount": discount if discount != 0.0 else None
        })


class BiedronkaReceiptParser(ReceiptParser):
    def __init__(self, pdf_path: str, text: str | None = None):
        self.text = pdf_to_str(pdf_path) if text is None else text
        self.regex_pattern = r"^(?P<name>.+?)\s+(?P<ptu>\S{1,3})\s+(?P<quantity>[\d,]+)x\s+(?P<unit_price>[\d,]+)\s+(?P<total_price>[\d,\s]+)(\nOpust (?P<discount>-[\d,\s]+)\n(?P<price_after_dicount>[\d,\s]+))?$"

    def _parse_regex_group(self, data: dict[str, str]) -> ReceiptDataRow:
        return ReceiptDataRow({
            "product": data['name'],
            "cost": to_float(data['total_price']),
            "discount": to_float(data['discount'])
        })
    

class GenericReceiptParser(ReceiptParser):
    parser: ReceiptParser

    STORE_NAMES = {
        "lidl": ('Lidl', 'LIDL', 'LID$', 'LI$L', 'L$DL'),
        "biedronka": ('Biedronka', 'BIEDRONKA', 'biedronka')
    }

    STORE_REGEX_PATTERN = r"^(?P<store_name>" + '|'.join(STORE_NAMES['lidl'] + STORE_NAMES['biedronka']) + r")\s+.*$"

    def __init__(self, img_path: str):
        if img_path.lower().endswith('.pdf'):
            self.text = pdf_to_str(img_path)
        else:
            self.text = image_to_str(img_path)

        pattern = re.compile(self.STORE_REGEX_PATTERN, re.MULTILINE)
        store_match = pattern.search(self.text)
        if store_match:
            store_name = store_match.group('store_name')
            if store_name in self.STORE_NAMES['biedronka']:
                self.parser = BiedronkaReceiptParser(img_path, text=self.text)
                # print("Detected store: Biedronka")
            else:
                self.parser = LidlReceiptParser(img_path, text=self.text)
                # print("Detected store: Lidl")
        else:
            raise ValueError("Could not determine the store from the receipt text.")


    def parse_receipt(self) -> ReceiptData:
        return self.parser.parse_receipt()


    def _parse_regex_group(self, data: dict[str, str]) -> ReceiptDataRow:
        pass